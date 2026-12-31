import java.awt.Color;
import java.io.File;
import javax.imageio.ImageIO;

/** Run from the fixture root with JDK 25 after the profile test. No mod classes needed. */
class VerifyLayers {
    public static void main(String[] args) throws Exception {
        // Iris writes white. The server's ColorModulate runs next. Allow for atmospheric tint and rounding.
        verify("layers-125",255,82,71);
        verify("layers-202",138,219,255);
        verify("layers-clear",255,255,255);
        verifyItems("layers-202");
    }
    private static void verifyItems(String frame) throws Exception {
        var image=ImageIO.read(new File("run/screenshots/"+frame+".png"));
        int apples=0, gold=0, w=image.getWidth(), h=image.getHeight();
        // The full ice pass multiplies red by .54, so even white cannot reach 150.
        // Sample the actual objects above the hotbar, independent of the player's skin.
        for(int y=h*56/100;y<h*88/100;y++) for(int x=0;x<w/5;x++) {
            var left=new Color(image.getRGB(x,y));
            var right=new Color(image.getRGB(w-1-x,y));
            if(left.getRed()>=150 && left.getRed()>left.getGreen()+55) apples++;
            if(right.getRed()>=150 && right.getGreen()>130 && right.getBlue()<120) gold++;
        }
        if(Math.min(apples,gold)<w*h/1000) throw new AssertionError("Held item colors missing");
        System.out.println("Ice zone retained "+apples+" apple and "+gold+" gold pixels");
    }
    private static void verify(String frame,int red,int green,int blue) throws Exception {
        var image=ImageIO.read(new File("run/screenshots/"+frame+".png"));
        int x=(int)(image.getWidth()*.94),y=(int)(image.getHeight()*.21);
        for(int dy=-2;dy<=2;dy++) for(int dx=-2;dx<=2;dx++) {
            var sample=new Color(image.getRGB(x+dx,y+dy));
            if(Math.abs(sample.getRed()-red)>16 || Math.abs(sample.getGreen()-green)>16 ||
                    Math.abs(sample.getBlue()-blue)>16) throw new AssertionError(frame+" got "+sample);
        }
        System.out.println(frame+" "+new Color(image.getRGB(x,y)));
    }
}
